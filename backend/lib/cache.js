// Redis cache-aside helper for the NexaBank backend.
// Cache failures never break a request — we always fall back to MongoDB.
import { createClient } from "redis";

let client = null;
let connected = false;

export function getRedis() {
  if (!client) {
    client = createClient({ url: process.env.REDIS_URL || "redis://localhost:6379" });
    client.on("error", (err) => console.error("Redis error:", err.message));
  }
  return client;
}

export async function connectRedis() {
  if (connected) return client;
  const c = getRedis();
  await c.connect();
  connected = true;
  console.log("Redis connected");
  return c;
}

export async function cacheGet(key) {
  try {
    const value = await getRedis().get(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key, value, ttl) {
  try {
    await getRedis().set(key, JSON.stringify(value), { EX: ttl || parseInt(process.env.CACHE_TTL || "60", 10) });
  } catch {
    /* ignore: caching is best-effort */
  }
}

export async function cacheDel(...keys) {
  try {
    if (keys.length) await getRedis().del(keys);
  } catch {
    /* ignore */
  }
}
