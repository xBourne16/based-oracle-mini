# Based Oracle V2 — release checklist

## This phase
- Use Wagmi/Viem and Base/injected wallet connectors for a normal Base web app; a verified Farcaster SDK host is told when the UI is ready, and an explicit Connect click uses its wallet. A URL query flag is not trusted as host detection.
- Publish the existing signed canonical Farcaster association, with Base mainnet and wallet capability declared. Remove the nonexistent webhook, empty owner declaration and duplicate Base app ID. Retire unused OnchainKit and old x402 libraries (premium still uses the existing direct USDC transfer, not the x402 protocol).
- Limit actual streamed JSON bytes before parsing; reject invalid UTF-8, JSON, media types and oversized bodies. Verify Base chain before checking a premium signature. Pin Farcaster Quick Auth audience to the canonical domain (or explicit trusted server configuration).
- Fail closed when Groq/Redis configuration is absent. The chat GET endpoint indicates configuration only, not external provider health. The UI preflights this before asking the wallet to sign.
- Run the unit suite and production-build HTTP smoke tests on pull requests. The critical production dependency audit is a gate, not a claim that all advisories have been resolved.

## Vercel owner action (never paste secret values into chat or GitHub)
In the project settings, configure **Preview** and eventually **Production**:
- `GROQ_API_KEY`
- Marketplace Upstash Redis: `KV_REST_API_URL` (HTTPS) and `KV_REST_API_TOKEN` (write token) are automatically created when the database is linked to this project. No manual copy required.
- Alternatively, a direct Upstash database uses the complete pair `UPSTASH_REDIS_REST_URL` (HTTPS) and `UPSTASH_REDIS_REST_TOKEN`. A complete valid direct pair takes precedence. Neither pair is mixed with the other; the read-only token is not accepted.
- Default Groq model: `openai/gpt-oss-120b` (Groq retired `llama-3.3-70b-versatile` for free/developer accounts on 2026-08-16). GPT-OSS uses low reasoning effort and a bounded 768-token completion budget; only the answer is returned. Optional `GROQ_MODEL` overrides the default, so choose an active model permitted by your Groq project.
- Optional: `BASE_RPC_URL` (server only), `FARCASTER_AUTH_DOMAIN` (trusted hostname, only if intentionally authenticating noncanonical preview).
- Optional: `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (public project identifier; current Base/injected wallet list does not require it).

Redeploy preview after environment changes. The Upstash Free plan in Vercel permits one database per account: Preview and Production may share it for initial validation. A shared database deliberately shares global/wallet rates and replay keys, so tests consume the same quota; avoid load testing and use separate databases/keys for deployment isolation when available. GET /api/agent/chat must return configured:true. GET /api/premium-oracle must verify chain 8453. The signed production manifest domain must not be rewritten to a Vercel preview hostname.

## Local / CI
Node 24, npm ci, npm test, npx tsc --noEmit, npm run build. Start the isolated production build without real credentials and run `BO_TEST_URL=http://localhost:3000 node tests/release-http.cjs`. Existing Playwright scripts in tests/ use mocked RPC and injected-wallet fixtures; run all four with an installed Chromium browser. None authorize a transaction on Base.

## Owner-only checks before main merge
- Open the authenticated Vercel preview on desktop, mobile and Coinbase Wallet/Base web browser. Check normal wallet connect, account switching, disconnect, network correction and cancelling. Verify canonical Farcaster embed/host and assets; local development copies may omit public binary assets.
- Simulate the four existing Base calls and attribution without spending money. Test real smart-account and EOA signature verification, transferred agent denial, real Redis replay/limits and Groq error handling. Review remaining dependency advisories.
- Confirm any real-spend test individually, including gas and USDC amount. Check canonical receipt, recipient, amount and Builder Code attribution. Never use the wallet seed or private key in the app.
- Verify all preview gates and agree the production environment configuration before merging this draft. If a release is faulty, use Vercel's previous deployment rollback and revert the merge rather than rewriting main history.

## Live agent response quality
- The owner successfully received a Groq AI reply using existing ERC-8004 identity #1244100 in preview. The response falsely described data feeds, cross-L2 features and staking, and displayed an unrendered Markdown table. Ground the system prompt in actual Based Oracle features, distinguish shared registry identity from off-chain AI, and normalize incidental Markdown to escaped plain text. Lower temperature and show an AI accuracy notice. This reduces, but cannot rule out, hallucinations; repeat the owner's live conversation test before release.

## Live service diagnostics
- A later signed chat returned the broad 503 catch-all status; the previous successful answer does not establish today’s provider health. Report fixed, non-sensitive stage codes for Base chain, signature, ownership, profile, Redis, AI connection, timeout and response failures. No credentials, raw provider bodies, wallet proof or prompt are logged. Retry with a fresh signature; a failed response is not model conversation history, and the draft is restored. Security checks remain fail-closed. A fresh signed preview request is needed to establish the actual failing dependency; no production release.

## Base registry RPC resilience
- Owner's signed preview request returned BASE_OWNER: signature verification had passed, but the block/owner read failed before Redis or Groq. The exact upstream RPC error remains unknown. The live screenshot also verified draft restoration and that errors no longer appear as AI messages.
- Replace separate block-number, owner and metadata reads for signed chat with a single Base Multicall3 eth_call at latest. In that same state, verify the actual chain ID 8453 and block timestamp (no older than 60 seconds, no more than 15 seconds ahead of the server clock). A valid different owner immediately receives denial; never look for a provider that agrees with the claimant.
- Default public registry endpoints: official Base RPC then https://base-rpc.publicnode.com (bounded 7-second timeouts, no farmed retries). Only public registry calls go to the fallback. Signature verification, premium receipt validation, Redis and provider credentials are unchanged; never fall back to cached/local ownership. If a dedicated BASE_RPC_URL is configured, only an explicitly configured BASE_RPC_FALLBACK_URL is used as its backup.
- Base docs warn public RPC is rate-limited and not suitable for production: https://docs.base.org/get-started/connect-to-base . PublicNode confirms its free shared endpoint and limits: https://base.publicnode.com/ . Prefer a dedicated server-only Base RPC before substantial production traffic. No paid plan or credentials were created in this phase.
- 44 unit tests, including actual Viem multicall encoding in a mocked transport, stale/wrong chain rejection, unavailable primary fallback, and owner mismatch without fallback. Live signed preview retest remains required.
