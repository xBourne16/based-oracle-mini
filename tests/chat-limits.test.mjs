import test from "node:test";
import assert from "node:assert/strict";
import { admitChat, chatLimitsConfigured } from "../app/lib/chatLimits.ts";

test("chat fails closed without a distributed limit store", async () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  assert.equal(chatLimitsConfigured(), false);
  await assert.rejects(admitChat("0x123","nonce"), /not configured/);
  if (originalUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = originalUrl;
  if (originalToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
});

test("chat uses an atomic shared limit command and denies replay, limit or store failure", async (t) => {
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
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});
