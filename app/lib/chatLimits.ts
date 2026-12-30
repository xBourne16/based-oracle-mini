// Distributed, atomic limits: serverless instances must share one Redis store.
// No in-memory fallback: if the store is absent/unreachable, paid AI calls stop.
export function chatLimitsConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL?.startsWith("https://") && process.env.UPSTASH_REDIS_REST_TOKEN);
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
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !url.startsWith("https://")) throw new Error("Chat limits are not configured");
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
