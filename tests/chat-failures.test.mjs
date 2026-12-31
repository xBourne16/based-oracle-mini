import test from "node:test";
import assert from "node:assert/strict";
import { classifyChatException } from "../app/lib/chatFailures.ts";

test("failure codes distinguish every signed chat dependency without exposing secrets", () => {
  const cases = { request:"CHAT_REQUEST", chain:"BASE_CHAIN", proof:"BASE_PROOF", owner:"BASE_OWNER", redis:"CHAT_STORE", profile:"BASE_PROFILE", ai:"AI_CONNECTION", answer:"AI_RESPONSE" };
  for (const [stage, code] of Object.entries(cases)) {
    const failure = classifyChatException(stage, new Error("secret-api-key and signature"));
    assert.equal(failure.code, code);
    assert.ok(failure.error.length > 20);
    assert.doesNotMatch(JSON.stringify(failure), /secret-api-key|and signature/);
  }
});

test("AI timeout is separate from a connection error; RPC failures remain RPC failures", () => {
  const timeout = new DOMException("private URL", "TimeoutError");
  assert.equal(classifyChatException("ai", timeout).code, "AI_TIMEOUT");
  assert.equal(classifyChatException("owner", timeout).code, "BASE_OWNER");
  assert.equal(classifyChatException("redis", timeout).code, "CHAT_STORE");
  assert.equal(classifyChatException("ai", new TypeError("fetch failed")).code, "AI_CONNECTION");
});
