# Based Oracle V2 — Phase 3: Agent Forge & Soul Passport

## Agent Forge 2.0

Four selectable archetypes (Seer, Sentinel, Scholar and Builder) add distinct, allowlisted conversational instructions. Registration continues to use the existing Base ERC-8004 identity registry and ERC-8021 suffix. The selected personality is a versioned application metadata extension, `basedOracle: { version: 1, archetype }`, inside the existing inline registration URI. The public form explains that name, description and archetype are onchain metadata. No new smart contracts, token, autonomous transactions, reputation service or paid features are introduced.

The chat backend still requires the signed request, current registry owner and shared anti-replay/rate limits. It derives the personality from the registered token URI at the same checked block as the owner read. Free-form names, descriptions and embedded prompt fields are never system instructions. Legacy or unsupported metadata uses the neutral persona; external URIs are not fetched. A failed RPC read does not silently authorize an unverified personality.

## Soul Passport

- Public read-only lookup by canonical uint256 agent ID; no wallet connection, signature, gas or USDC needed for lookup.
- `ownerOf` and `tokenURI` use the configured Base registry at the same block, after checking the chain ID.
- Passport shows the owner, registry, checked block, supported inline profile (if present), stable identity hash, and snapshot hash.
- Public deep link: `https://mini.basedoracle.space/?passport=AGENT_ID` (once deployed). Reopening reads the latest available block; it is not a permanent copy of an old snapshot.
- JSON export contains the full hashes and checked block. The stable identity hash is Keccak-256 of UTF-8 JSON with keys `chainId, registry, agentId` in that order, using the lowercase registry and canonical decimal ID. The snapshot hash is Keccak-256 of the JSON fields `schema, chainId, registry, agentId, owner, blockNumber, tokenURIHash, profile` in that order. The URI hash covers the original URI string. These checksums are not an issuer signature or independent proof of metadata claims.
- A connected current owner can select an existing agent from its passport, with an additional fresh registry check. This stores the selected ID locally and opens Forge; no new transaction. Chat authorization is separately checked by the server for each request.
- Only bounded inline JSON registration metadata is interpreted; external URLs are not fetched or rendered. Unknown/legacy archetypes are not invented. A missing registry token or failed read produces an explicit error rather than a fake passport.
- Base's latest available block can reorganize; the snapshot is an RPC observation, not finalized consensus proof. Transfer/update changes are reflected on refresh.

## Wallet connection fix

RainbowKit now receives its supported wallet connector metadata for Base Account and Browser Wallet rather than unlabelled raw Wagmi connectors. The prior modal could open without displaying either option. This adds no WalletConnect service or external project ID requirement; both choices still require live host testing.

## Verification

- TypeScript and production build pass; all 19 offline tests pass, including previous Phase 1/2 tests and 6 new profile/snapshot tests.
- `tests/ui-smoke.cjs` checks guest UI at five viewport sizes (1440, 1024, 768, 390, 320 widths).
- `tests/passport-ui.cjs` checks four sizes, radio selection, invalid ID, a mocked registry lookup, same-block RPC reads, JSON download, public deep link, nonexistent token, no horizontal overflow and page errors. No external traffic except simulated RPC is allowed.
- `tests/passport-owner-ui.cjs` checks a simulated browser wallet connection, ownership change between display and adoption (denied), current owner adoption, and local restoration after reload. Signing and transactions are never performed.
- Run with Playwright and a running production build: `BO_TEST_URL=http://localhost:3000 node tests/passport-ui.cjs`.

## Release gates

No live Base registration, ownership lookup or paid transaction was performed during development; all RPC and wallet checks in these browser tests are simulated. Groq/Redis live chat, a genuine Base wallet, Base RPC availability, Mini App host navigation and the Phase 1 dependency advisories remain release gates. The passport is not a new soulbound NFT or an independent attestation. The existing production site and main branch are unchanged until review and deployment.
