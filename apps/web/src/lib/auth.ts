import {
  createHmac,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify as cryptoVerify,
} from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "temper_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const NONCE_TTL_MS = 5 * 60 * 1000;
const MAX_PENDING_NONCES = 2_000;
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export interface WalletSession {
  wallet: string;
  exp: number;
}

interface PendingNonce {
  wallet: string;
  message: string;
  exp: number;
}

const globalAuth = globalThis as typeof globalThis & {
  __temperAuthNonces?: Map<string, PendingNonce>;
  __temperDevSessionSecret?: string;
};

function getNonceStore(): Map<string, PendingNonce> {
  if (!globalAuth.__temperAuthNonces) {
    globalAuth.__temperAuthNonces = new Map<string, PendingNonce>();
  }
  return globalAuth.__temperAuthNonces;
}

function getSessionSecret(): string {
  const configured =
    process.env.SESSION_SIGNING_SECRET?.trim() ||
    process.env.TEMPER_BOT_ENCRYPTION_KEY?.trim() ||
    process.env.GATE_PASS_SIGNING_SECRET?.trim() ||
    "";

  if (configured.length >= 32) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SIGNING_SECRET (or TEMPER_BOT_ENCRYPTION_KEY) must be configured (>= 32 chars) in production."
    );
  }

  if (!globalAuth.__temperDevSessionSecret) {
    globalAuth.__temperDevSessionSecret = randomBytes(32).toString("hex");
  }
  return globalAuth.__temperDevSessionSecret;
}

function decodeBase58(input: string): Uint8Array | null {
  if (!input || input.length > 64) return null;
  let zeros = 0;
  while (zeros < input.length && input[zeros] === "1") zeros += 1;

  const bytes: number[] = [];
  for (let i = zeros; i < input.length; i += 1) {
    const val = BASE58_ALPHABET.indexOf(input[i]!);
    if (val === -1) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j += 1) {
      carry += bytes[j]! * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }

  const out = new Uint8Array(zeros + bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    out[zeros + i] = bytes[bytes.length - 1 - i]!;
  }
  return out;
}

export function issueWalletAuthNonce(wallet: string): { nonce: string; message: string } {
  const store = getNonceStore();
  const now = Date.now();

  if (store.size >= MAX_PENDING_NONCES) {
    for (const [k, v] of store.entries()) {
      if (now >= v.exp) store.delete(k);
    }
    while (store.size >= MAX_PENDING_NONCES) {
      const oldest = store.keys().next().value;
      if (oldest === undefined) break;
      store.delete(oldest);
    }
  }

  const nonce = randomBytes(16).toString("hex");
  const issuedAt = new Date(now).toISOString();
  const message = [
    "Temper Automated Trading Session",
    `Wallet: ${wallet}`,
    `Nonce: ${nonce}`,
    `Issued: ${issuedAt}`,
    "Sign to verify wallet ownership. No gas or transaction is submitted.",
  ].join("\n");

  store.set(nonce, { wallet, message, exp: now + NONCE_TTL_MS });
  return { nonce, message };
}

export function verifyWalletAuthSignature(params: {
  wallet: string;
  nonce: string;
  signatureBase64: string;
}): boolean {
  const store = getNonceStore();
  const pending = store.get(params.nonce);
  if (!pending) return false;
  // Single-use nonce
  store.delete(params.nonce);

  if (Date.now() >= pending.exp || pending.wallet !== params.wallet) {
    return false;
  }

  const rawPubKey = decodeBase58(params.wallet);
  if (!rawPubKey || rawPubKey.length !== 32) return false;

  let sigBytes: Buffer;
  try {
    sigBytes = Buffer.from(params.signatureBase64, "base64");
  } catch {
    return false;
  }
  if (sigBytes.length !== 64) return false;

  try {
    const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(rawPubKey)]);
    const publicKeyObj = createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki",
    });
    return cryptoVerify(
      null,
      Buffer.from(pending.message, "utf8"),
      publicKeyObj,
      sigBytes
    );
  } catch {
    return false;
  }
}

export function createSignedSessionCookie(wallet: string): {
  value: string;
  maxAgeSec: number;
} {
  const secret = getSessionSecret();
  const payload: WalletSession = {
    wallet,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigHex = createHmac("sha256", secret).update(payloadB64).digest("hex");
  return {
    value: `${payloadB64}.${sigHex}`,
    maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export async function requireWalletSession(): Promise<WalletSession | null> {
  try {
    const secret = getSessionSecret();
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!raw) return null;

    const parts = raw.split(".");
    if (parts.length !== 2) return null;
    const [payloadB64, sigHex] = parts;
    if (!payloadB64 || !sigHex || !/^[a-f0-9]{64}$/i.test(sigHex)) return null;

    const expected = createHmac("sha256", secret).update(payloadB64).digest("hex");
    if (
      sigHex.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sigHex, "hex"), Buffer.from(expected, "hex"))
    ) {
      return null;
    }

    const session = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as WalletSession;
    if (!session.wallet || typeof session.exp !== "number" || Date.now() >= session.exp) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}
