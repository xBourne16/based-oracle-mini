// Run against an isolated local production build WITHOUT any real credentials.
const assert = require("node:assert/strict");
const base = new URL(process.env.BO_TEST_URL || "http://localhost:3000");
const req = (path, options) => fetch(new URL(path, base), options);
(async () => {
  const manifest = await req("/.well-known/farcaster.json");
  assert.equal(manifest.status, 200);
  const data = await manifest.json();
  assert.deepEqual(JSON.parse(Buffer.from(data.accountAssociation.payload, "base64url").toString()), { domain: "mini.basedoracle.space" });
  assert.deepEqual(data.miniapp.requiredChains, ["eip155:8453"]);
  assert.equal("webhookUrl" in data.miniapp, false);
  const home = await req("/");
  const markup = await home.text();
  assert.equal(home.status, 200);
  assert.equal((markup.match(/<meta name="base:app_id"/g) || []).length, 1);
  assert.match(markup, /name="fc:miniapp"/);
  for (const [body, status, type] of [
    ["{", 400, "application/json"],
    ["{}", 400, "application/json"],
    [JSON.stringify("✦".repeat(13000)), 413, "application/json"],
    ["{}", 415, "text/plain"],
  ]) {
    const res = await req("/api/premium-oracle", { method: "POST", headers: { "content-type": type }, body });
    assert.equal(res.status, status);
    assert.match(res.headers.get("cache-control"), /no-store/);
  }
  const auth = await req("/api/auth", { headers: { origin: "https://attacker.invalid" } });
  assert.equal(auth.status, 401);
  assert.match(auth.headers.get("cache-control"), /no-store/);
  const chat = await req("/api/agent/chat");
  assert.equal(chat.status, 503);
  assert.deepEqual(await chat.json(), { configured: false });
  assert.match(chat.headers.get("cache-control"), /no-store/);
  const refused = await req("/api/agent/chat", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(refused.status, 503);
  console.log("Release HTTP smoke passed (manifest, embed, body limits, auth and fail-closed chat).");
})().catch(error => { console.error(error); process.exit(1); });
