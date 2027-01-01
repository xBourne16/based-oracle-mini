import test from "node:test";
import assert from "node:assert/strict";
import { admitChat, chatLimitsConfigured } from "../app/lib/chatLimits.ts";

const redisKeys = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL",
  "KV_REST_API_TOKEN", "KV_REST_API_READ_ONLY_TOKEN"];

function isolateCredentials(t) {
  const original = Object.fromEntries(redisKeys.map(key => [key, process.env[key]]));
  for (const key of redisKeys) delete process.env[key];
  t.after(() => {
    for (const key of redisKeys) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
}

test("chat fails closed without a distributed limit store", async (t) => {
  isolateCredentials(t);
  assert.equal(chatLimitsConfigured(), false);
  await assert.rejects(admitChat("0x123","nonce"), /not configured/);
});

test("chat uses an atomic shared limit command and denies replay, limit or store failure", async (t) => {
  isolateCredentials(t);
  process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  let result = 1, status = 200;
  t.mock.method(globalThis,"fetch", async (url,options) => {
    const command=JSON.parse(options.body);
    assert.equal(url,"https://example.invalid");
    assert.equal(command[0],"EVAL");
    assert.equal(command[2],3);
    assert.deepEqual(command.slice(3),["oracle:chat:wallet:0xabc","oracle:chat:global","oracle:chat:nonce:0xabc:nonce"]);
    assert.ok(command[1].includes('redis.call("EXISTS", KEYS[3])'));
    assert.ok(command[1].includes('redis.call("INCR", KEYS[1])'));
    return new Response(JSON.stringify({result}),{status});
  });
  assert.equal(await admitChat("0xABC","nonce"),true);
  result=0;
  assert.equal(await admitChat("0xABC","nonce"),false);
  status=503;
  await assert.rejects(admitChat("0xABC","nonce"),/unavailable/);
});


test("Vercel Marketplace credentials use the writable token and shared keys", async (t) => {
  isolateCredentials(t);
  process.env.KV_REST_API_URL = "https://marketplace.invalid";
  process.env.KV_REST_API_TOKEN = "marketplace-write";
  process.env.KV_REST_API_READ_ONLY_TOKEN = "never-use-this";
  process.env.UPSTASH_REDIS_REST_URL = "https://incomplete-direct.invalid";
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://marketplace.invalid");
    assert.equal(options.headers.Authorization, "Bearer marketplace-write");
    const command = JSON.parse(options.body);
    assert.deepEqual(command.slice(3), ["oracle:chat:wallet:0xabc", "oracle:chat:global", "oracle:chat:nonce:0xabc:nonce"]);
    return Response.json({ result: 1 });
  });
  assert.equal(chatLimitsConfigured(), true);
  assert.equal(await admitChat("0xABC", "nonce"), true);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("complete direct credentials take precedence and incomplete pairs are never mixed", async (t) => {
  isolateCredentials(t);
  process.env.UPSTASH_REDIS_REST_URL = "https://direct.invalid";
  process.env.KV_REST_API_TOKEN = "unrelated-token";
  process.env.KV_REST_API_READ_ONLY_TOKEN = "read-only";
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://direct.invalid");
    assert.equal(options.headers.Authorization, "Bearer direct-write");
    return Response.json({ result: 1 });
  });
  assert.equal(chatLimitsConfigured(), false);
  await assert.rejects(admitChat("0xABC","nonce"), /not configured/);
  assert.equal(fetchMock.mock.callCount(), 0);
  process.env.KV_REST_API_URL = "http://insecure.invalid";
  assert.equal(chatLimitsConfigured(), false);
  process.env.KV_REST_API_URL = "https://marketplace.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "direct-write";
  assert.equal(await admitChat("0xABC","nonce"), true);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("encrypted endpoint and writable token are required", async (t) => {
  isolateCredentials(t);
  process.env.KV_REST_API_URL = "https://marketplace.invalid";
  process.env.KV_REST_API_READ_ONLY_TOKEN = "read-only";
  assert.equal(chatLimitsConfigured(), false);
  process.env.KV_REST_API_TOKEN = "write-token";
  process.env.KV_REST_API_URL = "http://marketplace.invalid";
  assert.equal(chatLimitsConfigured(), false);
  process.env.KV_REST_API_URL = "https://user:password@marketplace.invalid";
  assert.equal(chatLimitsConfigured(), false);
});
