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
  const signal = await req("/signal/191?luck=165");
  assert.equal(signal.status, 200);
  const signalMarkup = await signal.text();
  assert.match(signalMarkup, /Digital Rebellion/);
  assert.match(signalMarkup, /twitter:card/);
  assert.match(signalMarkup, /summary_large_image/);
  assert.match(signalMarkup, /signal-image\/191\?luck=165/);
  assert.match(signalMarkup, /fc:miniapp/);
  for (const userAgent of ["Twitterbot/1.0", "Farcaster", "Mozilla/5.0"]) {
    const response = await req("/signal/191?luck=165", { headers: { "user-agent": userAgent } });
    assert.equal(response.status, 200);
    const html = await response.text();
    const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] || "";
    assert.match(head, /name="fc:miniapp"/, userAgent);
    assert.match(head, /name="fc:frame"/, userAgent);
    assert.match(head, /name="twitter:card" content="summary_large_image"/, userAgent);
    assert.match(head, /property="og:image"/, userAgent);
  }
  for (const [format, height] of [["x",630],["fc",800]]) {
    const image = await req("/api/signal-image/191?luck=165&format=" + format);
    assert.equal(image.status,200);
    assert.match(image.headers.get("content-type"), /image\/png/);
    const png = Buffer.from(await image.arrayBuffer());
    assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16),1200);
    assert.equal(png.readUInt32BE(20),height);
  }
  assert.equal((await req("/api/signal-image/374")).status,404);
  assert.equal((await req("/api/signal-proof/191?tx=invalid")).status,400);
  console.log("Release HTTP smoke passed (manifest, embed, body limits, auth, fail-closed chat, signal metadata and PNG dimensions).");
})().catch(error => { console.error(error); process.exit(1); });
