import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedJson } from "../app/lib/requestBody.ts";
import { initializeMiniApp } from "../app/lib/miniAppLifecycle.ts";
import { minikitConfig } from "../minikit.config.ts";

const json = (body, headers = {}) => new Request("https://example.invalid", { method: "POST", body, headers: { "content-type": "application/json", ...headers } });

test("JSON reader accepts split UTF-8 and rejects malformed payloads", async () => {
  const payload = '{"message":"✦"}';
  const bytes = new TextEncoder().encode(payload);
  const stream = new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  } });
  const request = new Request("https://example.invalid", {
    method: "POST", body: stream, duplex: "half", headers: { "content-type": "application/json; charset=utf-8" },
  });
  assert.deepEqual(await readBoundedJson(request, bytes.length), { ok: true, value: { message: "✦" } });
  assert.equal((await readBoundedJson(json("{"), 100)).status, 400);
  assert.equal((await readBoundedJson(json(Uint8Array.of(0xff)), 100)).status, 400);
  assert.equal((await readBoundedJson(json("{}", { "content-type": "text/plain" }), 100)).status, 415);
});

test("JSON reader enforces bytes even without a trustworthy length", async () => {
  assert.equal((await readBoundedJson(json("{}", { "content-length": "101" }), 100)).status, 413);
  assert.equal((await readBoundedJson(json('"✦✦✦"', { "content-length": "2" }), 8)).status, 413);
  assert.deepEqual(await readBoundedJson(json("{}"), 2), { ok: true, value: {} });
});

test("Farcaster lifecycle notifies only an SDK-confirmed host", async () => {
  let ready = 0;
  const actions = { ready: async () => { ready++; } };
  assert.equal(await initializeMiniApp({ isInMiniApp: async () => false, actions }), false);
  assert.equal(await initializeMiniApp({ isInMiniApp: async () => { throw Error(); }, actions }), false);
  assert.equal(ready, 0);
  assert.equal(await initializeMiniApp({ isInMiniApp: async () => true, actions }), true);
  assert.equal(ready, 1);
  assert.equal(await initializeMiniApp({ isInMiniApp: async () => true, actions: { ready: async () => { throw Error(); } } }), true);
});

test("manifest points at canonical signed domain and claims only implemented capabilities", () => {
  const { miniapp } = minikitConfig;
  assert.equal(new URL(miniapp.homeUrl).hostname, "mini.basedoracle.space");
  assert.deepEqual(miniapp.requiredChains, ["eip155:8453"]);
  assert.deepEqual(miniapp.requiredCapabilities, ["wallet.getEthereumProvider"]);
  assert.equal("webhookUrl" in miniapp, false);
  assert.equal("baseBuilder" in minikitConfig, false);
  for (const url of [miniapp.iconUrl, miniapp.splashImageUrl, miniapp.heroImageUrl, miniapp.ogImageUrl, ...miniapp.screenshotUrls]) {
    assert.equal(new URL(url).origin, "https://mini.basedoracle.space");
  }
});
