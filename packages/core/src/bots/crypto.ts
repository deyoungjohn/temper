import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import type { EncryptedScriptEnvelope } from "./types.js";

const DEFAULT_DEV_SECRET = "temper-local-dev-only-never-use-in-prod";

function deriveKey(ownerWallet: string, masterSecret?: string): Buffer {
  const configured = (masterSecret ?? process.env.TEMPER_BOT_ENCRYPTION_KEY ?? "").trim();
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    if (!configured) {
      throw new Error("TEMPER_BOT_ENCRYPTION_KEY must be set in production.");
    }
    if (configured.length < 32) {
      throw new Error("TEMPER_BOT_ENCRYPTION_KEY must be at least 32 characters in production.");
    }
  }
  const secret = configured || DEFAULT_DEV_SECRET;
  const salt = createHash("sha256")
    .update(`temper-bot-v1:${ownerWallet.trim()}`)
    .digest();
  return scryptSync(secret, salt, 32);
}

export function sha256Script(source: string): string {
  return createHash("sha256").update(source, "utf8").digest("hex");
}

/**
 * Encrypts Pine Script source at rest with AES-256-GCM keyed per owner wallet.
 * Decrypted strictly in worker memory during scheduled bar evaluation.
 */
export function encryptPineScript(
  source: string,
  ownerWallet: string,
  masterSecret?: string
): EncryptedScriptEnvelope {
  const key = deriveKey(ownerWallet, masterSecret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(source, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    algorithm: "aes-256-gcm",
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
    ciphertextHex: ciphertext.toString("hex"),
  };
}

export function decryptPineScript(
  envelope: EncryptedScriptEnvelope,
  ownerWallet: string,
  masterSecret?: string
): string {
  const key = deriveKey(ownerWallet, masterSecret);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(envelope.ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(envelope.authTagHex, "hex"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertextHex, "hex")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}
