import { Redis } from "@upstash/redis";

export interface CacheClient {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  readonly backend: "upstash" | "memory";
}

interface MemoryEntry {
  value: unknown;
  expiresAtMs: number;
}

class InMemoryTtlCache implements CacheClient {
  public readonly backend = "memory" as const;
  private readonly store = new Map<string, MemoryEntry>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    const ttlMs = Math.max(0, ttlSeconds) * 1000;
    this.store.set(key, {
      value,
      expiresAtMs: Date.now() + ttlMs,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }
}

class UpstashCache implements CacheClient {
  public readonly backend = "upstash" as const;
  private readonly client: Redis;

  constructor(url: string, token: string) {
    this.client = new Redis({ url, token });
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.client.get<T>(key);
    return value ?? null;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.client.set(key, value, { ex: Math.max(1, Math.floor(ttlSeconds)) });
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }
}

let cachedClient: CacheClient | null = null;

export function createCacheClient(env: Record<string, string | undefined> = process.env): CacheClient {
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashCache(url, token);
  }
  return new InMemoryTtlCache();
}

export function getCacheClient(): CacheClient {
  if (!cachedClient) {
    cachedClient = createCacheClient();
  }
  return cachedClient;
}
