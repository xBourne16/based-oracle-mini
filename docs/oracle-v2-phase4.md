# Based Oracle V2 — Phase 4: Oracle Journey

## Scope

Oracle Journey adds a responsive, wallet-scoped **device-local** game archive. It is not an onchain XP ledger, token, NFT collection, claimable reward, airdrop allocation, or verified reputation. The existing Base contracts and ERC-8021 attribution remain unchanged. No payment feature awards XP.

- A successful Oracle app receipt records a consultation; a successful daily GM app receipt records a GM. The receipt block's Base timestamp determines the UTC day, rather than a browser-generated time.
- Scoring: 100 XP for an Oracle day + 25 XP for a GM day + 25 XP for both on the same UTC day. Each action earns points once per UTC day and a transaction hash is recorded at most once. Actual contract cooldowns still apply; never send extra transactions for XP.
- Six levels: Initiate (0), Listener (300), Seeker (900), Adept (2,000), Oracle (4,000), Ascendant (8,000).
- Eight achievements track Oracle/GM milestones, alignment, seven consecutive Oracle days, rarity, ten distinct cards and 30 Oracle days. No award is transferable or worth money.
- A seven-day activity view and current/best Oracle streaks derive from recorded days. The current streak can start today or yesterday; a gap longer than one day resets it.
- Collection shows distinct cards from the existing V2 catalogue using the same deterministic wallet+transaction draw as Oracle, groups duplicate draws, includes BaseScan receipt links, rarity filters, search and pagination. The current catalogue is part of the V2 draw algorithm: keep it versioned/immutable when introducing future card sets so old hashes are not reinterpreted. These are not NFTs.

## Recovery and trust boundary

The archive stores at most 5,000 normalized records per wallet in browser localStorage. Storage is not tamper-proof, and may disappear if the user clears data; if writes fail, the UI describes session-only records. RPC-checked direct recovery is read-only and can restore old calls without re-sending a transaction. It requires:

- Base chain ID 8453, successful receipt and matching transaction/block hashes.
- The same wallet as sender in the transaction and receipt, zero value and exact expected Oracle or GM contract and method selector, either bare calldata or the existing Builder Code suffix.
- The matching block timestamp determines the day. Incorrect wallet, unsupported call, reverted or absent receipt fails.

This method deliberately does **not** infer internal calls in relayer/AA bundles. Smart-wallet app actions still record successful app receipts locally, but bundled historical transactions cannot be independently restored by this direct-call method. A record made from a successful app receipt is not a proof of the individual internal smart-account call. Previous history is not modified or blindly promoted into XP. Old direct calls can be restored manually using a hash (including the latest saved Oracle hash). Their cards use the deterministic V2 draw, which may differ from a legacy pre-V2 reading.

There is no shared backend or authenticated global leaderboard. Concurrent cross-tab edits and browser data loss are possible; no externally trusted entitlement relies on these points.

## Tests

`node --test tests/*.test.mjs` runs 26 offline tests, including seven new tests for successful/matching receipts, UTC block timestamps, direct-call recovery validation, duplicate and daily caps, level/streak logic, rarity and malformed/capped archives. Production build and TypeScript checks are required.

Browser test: `BO_TEST_URL=http://localhost:3000 node tests/journey-ui.cjs` with Playwright and a running production build. The test intercepts wallet/RPC traffic so no real connection or transaction is made. It checks responsive guest pages, simulated transaction receipts, alignment, recovery/duplicate handling, collection and achievements, local reload and wallet isolation. Previous Phase 2/3 smoke tests remain available.

## Release gates

Live Base contract and wallet checks, genuine smart-wallet receipt semantics, Base Mini App host, Groq/Redis and remaining dependency advisories must be validated before deploying. Main and the existing production site remain unchanged during this draft.
