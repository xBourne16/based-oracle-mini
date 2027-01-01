// Distributed, atomic limits: serverless instances must share one Redis store.
// No in-memory fallback: if the store is absent/unreachable, paid AI calls stop.
// The Vercel Marketplace installs KV_REST_API_* rather than UPSTASH_*.
// Resolve complete credential pairs only; never combine different databases
// or accidentally use the read-only token for atomic rate-limit writes.
function redisCredentials() {
  const pairs = [
    [process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN],
    [process.env.KV_REST_API_URL, process.env.KV_REST_API_TOKEN],
  ];
  for (const [url, token] of pairs) {
    if (!url || !token?.trim()) continue;
    try {
      const endpoint = new URL(url);
      if (endpoint.protocol === "https:" && !endpoint.username && !endpoint.password) {
        return { url, token };
      }
    } catch { /* Ignore malformed configuration, not runtime errors. */ }
  }
  return null;
}

export function chatLimitsConfigured() {
  return redisCredentials() !== null;
}

const LIMIT_SCRIPT = `
if redis.call("EXISTS", KEYS[3]) == 1 then return 0 end
if tonumber(redis.call("GET", KEYS[1]) or "0") >= 12 then return 0 end
if tonumber(redis.call("GET", KEYS[2]) or "0") >= 120 then return 0 end
redis.call("SET", KEYS[3], "1", "EX", 600)
local wallet = redis.call("INCR", KEYS[1])
if wallet == 1 then redis.call("EXPIRE", KEYS[1], 60) end
local global = redis.call("INCR", KEYS[2])
if global == 1 then redis.call("EXPIRE", KEYS[2], 60) end
return 1
`;

export async function admitChat(address: string, nonce: string) {
  const credentials = redisCredentials();
  if (!credentials) throw new Error("Chat limits are not configured");
  const { url, token } = credentials;
  // Shared database = shared nonce, wallet and global limits across preview
  // and production. This preserves the shared Groq key budget and replay guard.
  const wallet = address.toLowerCase();
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", LIMIT_SCRIPT, 3, `oracle:chat:wallet:${wallet}`, "oracle:chat:global", `oracle:chat:nonce:${wallet}:${nonce}`]),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Chat limit store unavailable");
  const value = await response.json();
  if (value.result !== 0 && value.result !== 1) throw new Error("Invalid chat limit response");
  return value.result === 1;
}
