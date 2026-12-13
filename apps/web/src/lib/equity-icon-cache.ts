import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ALLOWLISTED_ALL_MINTS } from "@temper/core";

interface CachedIconEntry {
  file: string;
  contentType: string;
  sourceUrl: string;
  fetchedAt: string;
}

interface IconManifest {
  version: 1;
  icons: Record<string, CachedIconEntry>;
}

export interface ServedIcon {
  buffer: Buffer;
  contentType: string;
  cacheState: "HIT-MEM" | "HIT-DISK" | "FETCHED-COINGECKO";
}

const OUTBOUND_TIMEOUT_MS = 8_000;
const MAX_ICON_BYTES = 512 * 1024;
const DEFAULT_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const GECKOTERMINAL_PUBLIC_BASE = "https://api.geckoterminal.com/api/v2";

const ALLOWLISTED_MINTS_LIST = Array.from(new Set(Object.values(ALLOWLISTED_ALL_MINTS)));
const ALLOWLISTED_MINT_SET = new Set<string>(ALLOWLISTED_MINTS_LIST);

const memoryCache = new Map<string, { buffer: Buffer; contentType: string }>();
let manifestCache: IconManifest | null = null;
let inFlightWarmup: Promise<void> | null = null;
let lastWarmupAttemptMs = 0;
const WARMUP_RETRY_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes before retrying missing mints

function getCacheDir(): string {
  const baseDir = process.env.TEMPER_DATA_DIR?.trim() || path.join(process.cwd(), ".temper-data");
  return path.join(baseDir, "equity-icons");
}

function getManifestPath(): string {
  return path.join(getCacheDir(), "manifest.json");
}

function ensureCacheDir(): void {
  const dir = getCacheDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function loadManifest(): IconManifest {
  if (manifestCache) return manifestCache;
  try {
    const raw = fs.readFileSync(getManifestPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<IconManifest>;
    if (parsed && parsed.icons && typeof parsed.icons === "object") {
      manifestCache = { version: 1, icons: parsed.icons };
      return manifestCache;
    }
  } catch {
    // No manifest yet on first run
  }
  manifestCache = { version: 1, icons: {} };
  return manifestCache;
}

function saveManifestAtomic(manifest: IconManifest): void {
  ensureCacheDir();
  const target = getManifestPath();
  const tmp = `${target}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2), "utf8");
  fs.renameSync(tmp, target);
  manifestCache = manifest;
}

function extFromContentType(contentType: string): string {
  const lower = contentType.toLowerCase();
  if (lower.includes("webp")) return ".webp";
  if (lower.includes("svg")) return ".svg";
  if (lower.includes("jpeg") || lower.includes("jpg")) return ".jpg";
  if (lower.includes("gif")) return ".gif";
  return ".png";
}

function isAllowedImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function readIconFromDisk(mint: string): { buffer: Buffer; contentType: string } | null {
  const manifest = loadManifest();
  const entry = manifest.icons[mint];
  if (!entry) return null;
  // Prevent any path traversal from tampered manifest
  const safeFile = path.basename(entry.file);
  const fullPath = path.join(getCacheDir(), safeFile);
  if (!fs.existsSync(fullPath)) return null;
  try {
    const buffer = fs.readFileSync(fullPath);
    if (buffer.length === 0) return null;
    memoryCache.set(mint, { buffer, contentType: entry.contentType });
    return { buffer, contentType: entry.contentType };
  } catch {
    return null;
  }
}

function writeIconAtomic(
  mint: string,
  buffer: Buffer,
  contentType: string,
  sourceUrl: string
): void {
  ensureCacheDir();
  const ext = extFromContentType(contentType);
  const filename = `${mint}${ext}`;
  const fullPath = path.join(getCacheDir(), filename);
  const tmp = `${fullPath}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, buffer);
  fs.renameSync(tmp, fullPath);

  const manifest = loadManifest();
  manifest.icons[mint] = {
    file: filename,
    contentType,
    sourceUrl,
    fetchedAt: new Date().toISOString(),
  };
  saveManifestAtomic(manifest);
  memoryCache.set(mint, { buffer, contentType });
}

interface MultiTokenApiItem {
  attributes?: {
    address?: string;
    image_url?: string | null;
  };
}

async function fetchIconUrlsFromCoinGecko(mints: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  const apiKey = (process.env.MARKET_DATA_API_KEY ?? process.env.CG_PRO_API_KEY)?.trim() || "";
  const apiHeader = process.env.MARKET_DATA_API_HEADER?.trim() || "x-cg-pro-api-key";
  const proBase = (process.env.MARKET_DATA_API_BASE_URL ?? DEFAULT_PRO_BASE_URL).replace(/\/+$/, "");

  const headers: Record<string, string> = {
    accept: "application/json",
  };
  if (apiKey) {
    headers[apiHeader] = apiKey;
  }

  // Batch up to 30 Solana token mints per call (CoinGecko / GeckoTerminal limit)
  for (let i = 0; i < mints.length; i += 30) {
    const batch = mints.slice(i, i + 30);
    const joined = batch.map(encodeURIComponent).join(",");
    const endpoints: Array<{ url: string; hdrs: Record<string, string> }> = [];
    if (apiKey) {
      endpoints.push({
        url: `${proBase}/onchain/networks/solana/tokens/multi/${joined}`,
        hdrs: headers,
      });
    }
    endpoints.push({
      url: `${GECKOTERMINAL_PUBLIC_BASE}/networks/solana/tokens/multi/${joined}`,
      hdrs: { accept: "application/json" },
    });

    for (const ep of endpoints) {
      try {
        const res = await fetch(ep.url, {
          headers: ep.hdrs,
          redirect: "error",
          signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
        });
        if (!res.ok) continue;
        const json = (await res.json()) as { data?: MultiTokenApiItem[] };
        for (const item of json.data ?? []) {
          const addr = item.attributes?.address;
          const img = item.attributes?.image_url;
          if (addr && img && img !== "missing.png" && isAllowedImageUrl(img)) {
            found.set(addr, img);
          }
        }
        break;
      } catch {
        // Try next fallback endpoint
      }
    }
  }

  return found;
}

async function downloadAndCacheIcon(mint: string, imageUrl: string): Promise<boolean> {
  if (!isAllowedImageUrl(imageUrl)) return false;
  try {
    const res = await fetch(imageUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const rawType = (res.headers.get("content-type") ?? "image/png").split(";")[0]?.trim() || "image/png";
    if (!rawType.startsWith("image/")) return false;
    const arr = await res.arrayBuffer();
    if (arr.byteLength === 0 || arr.byteLength > MAX_ICON_BYTES) return false;
    writeIconAtomic(mint, Buffer.from(arr), rawType, imageUrl);
    return true;
  } catch {
    return false;
  }
}

async function warmMissingIconsOnce(): Promise<void> {
  const manifest = loadManifest();
  const missing = ALLOWLISTED_MINTS_LIST.filter((mint) => {
    if (memoryCache.has(mint)) return false;
    if (manifest.icons[mint] && readIconFromDisk(mint)) return false;
    return true;
  });

  if (missing.length === 0) return;

  const now = Date.now();
  if (now - lastWarmupAttemptMs < WARMUP_RETRY_COOLDOWN_MS) return;
  lastWarmupAttemptMs = now;

  const urlMap = await fetchIconUrlsFromCoinGecko(missing);
  if (urlMap.size === 0) return;

  // Download icons with bounded concurrency (6 at a time)
  const entries = Array.from(urlMap.entries());
  const CONCURRENCY = 6;
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const chunk = entries.slice(i, i + CONCURRENCY);
    await Promise.all(chunk.map(([mint, url]) => downloadAndCacheIcon(mint, url)));
  }
}

export function isAllowlistedEquityMint(mint: string): boolean {
  return ALLOWLISTED_MINT_SET.has(mint);
}

/**
 * Returns the binary icon for an allowlisted Solana equity mint.
 * Fetches from CoinGecko at most once per mint and caches permanently on disk + in memory.
 */
export async function getOrFetchEquityIcon(mint: string): Promise<ServedIcon | null> {
  if (!ALLOWLISTED_MINT_SET.has(mint)) return null;

  const mem = memoryCache.get(mint);
  if (mem) {
    return { buffer: mem.buffer, contentType: mem.contentType, cacheState: "HIT-MEM" };
  }

  const disk = readIconFromDisk(mint);
  if (disk) {
    return { buffer: disk.buffer, contentType: disk.contentType, cacheState: "HIT-DISK" };
  }

  if (!inFlightWarmup) {
    inFlightWarmup = warmMissingIconsOnce().finally(() => {
      inFlightWarmup = null;
    });
  }
  await inFlightWarmup;

  const afterWarmup = memoryCache.get(mint) ?? readIconFromDisk(mint);
  if (afterWarmup) {
    return {
      buffer: afterWarmup.buffer,
      contentType: afterWarmup.contentType,
      cacheState: "FETCHED-COINGECKO",
    };
  }

  return null;
}
