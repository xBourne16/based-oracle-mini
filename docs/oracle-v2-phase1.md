# Based Oracle 2.0 — Phase 1 release gates

Development branch only. Do not merge or deploy until owner completes the release gates below.

## Included
- Require successful Base receipts, reject cancelled/replaced consult/GM/register operations, and validate the exact ERC-8004 Registered event for the connected owner.
- Choose a single deterministic, versioned entertainment card from address + transaction hash. Preserve 45/30/15/8/2 percent rarity weights; keep quote, rarity, share and history in sync. The draw is reproducible with the v1 ordered card list, not manipulation-resistant randomness, and must not underpin valuable prizes.
- Restore the current card and newest newly-created agent in the same browser for the wallet address. This is not cross-device history or a full agent index.
- Direct USDC Premium: unchanged 0.001 USDC and recipient, explicit Base chain, ERC-8021 suffix, verify successful USDC Transfer with exact claimant and receiver. Signature binds the request to its hash. An already-paid receipt returns one fixed response to its authenticated payer: repeated recovery does not grant a new purchase or change state. This is intentionally idempotent, not x402.
- Store pending payment hash before waiting for confirmation; offer manual recovery by transaction hash without a second payment. Existing valid historic payments may be recovered. Network fees remain separate. The premium API changes from historical GET-with-hash to a signed POST; its GET is a readiness probe only. This is a breaking change for any external client using the former API.
- AI chat verifies a signed, bounded, expiring request, current onchain ERC-8004 owner, and atomically enforces wallet/global limits and nonce reuse prevention using a shared Redis store. No configured store = fail closed. Each chat request currently requires a wallet signature; a short-lived wallet session can replace this UX in the next phase.
- Update Next.js 15.5.x to its current patch version, allow viewport zoom.
- Keep existing contract addresses, transaction amounts, builder code and production branch.

## Server configuration needed for AI chat
Set the following **server-only** environment variables in the preview environment, never in source code:
- GROQ_API_KEY (existing)
- GROQ_MODEL (optional, existing)
- UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (new, dedicated Redis database with EVAL enabled)
- BASE_RPC_URL (optional trusted Base Mainnet HTTPS RPC endpoint; defaults to https://mainnet.base.org)

The rate limits are 12 calls per minute per verified wallet and 120 globally. Configure provider-side quotas and platform-level request limits separately. Keep Redis capacity/availability monitored and do not expose tokens. No external database or API account has been provisioned by this change. Chat will be unavailable until those credentials are configured.

## Test locally
Use Node.js 24 or later:
```
npm ci
node --test tests/*.test.mjs
npx --no-install tsc --noEmit --incremental false
npm run build
npm audit
```

Tests use synthetic receipts, test-only wallets and a mocked Redis HTTP service. They are not blockchain transactions or live provider tests. No real funds should be sent during offline tests.

Baseline audit: 67 findings (2 critical, 39 high, 26 moderate). After the targeted Next 15.5.31 and cross-spawn 7.1.2 updates: 65 findings (0 critical, 39 high, 26 moderate). This does not imply the app is free of vulnerabilities. No broad automatic dependency upgrades were applied.

## Release gates — owner review
1. Verify Next and third-party dependency audit, then address any residual risks with focused upgrades.
2. In preview, configure Redis and Groq. Test rate-limit/nonce replay behaviour against real Redis, malformed requests, wrong wallet, transferred agent and provider failures.
3. Join Base with an injected wallet and Base Account, test reconnect/account switch, wrong network, cancellation, reload and mini-frame/web layouts. Verify signatures including smart accounts before enabling premium or AI chat.
4. Simulate consult/GM/register/payment original and attributed calldata on Base with same sender/block/value. Check actual contract ABI/cooldowns and dashboard Builder Code; no contract deployment is planned.
5. After explicit owner approval for each real-money test, confirm gas budget and check receipt and attribution for each supported wallet path. Test a failed/replaced payment and recovery (do not pay twice). Confirm precisely 0.001 USDC, expected receiver, actual payer and fixed response.
6. Merge and deploy only after reviewed preview passes. Test existing users' local storage migration. No production changes or onchain writes in this phase.

## Subsequent phases
Real facilitator-based x402, session-based authentication, full cross-device/indexed agent discovery, Soul Passport, Farcaster lifecycle and unified mobile/web navigation remain separate tasks. Do not present the current card draw or agent identity as proof of AI truth or financial prediction.
