# Based Oracle V2 — Phase 2

This phase is a responsive interface refresh on top of Phase 1, not a contract migration.

- One dashboard for desktop, mobile, and the `?mini=1` view: Oracle Chamber, Agent Forge, and Transmission History.
- Daily Oracle, GM, and optional USDC premium are independently accessible. Existing contracts, payment amount, transaction confirmation and payment recovery remain in place.
- Wallet status, daily cooldown, rarity, lucky number, card sharing/export, and BaseScan links have dedicated states. A disconnected wallet does not display fictitious statistics.
- Agent registration and conversation are separated from the daily Oracle flow. Local history and agent persistence are labeled as device-local.
- The blue Oracle sphere is CSS art. The existing ambient audio is opt-in; sound defaults to off.
- Responsive bottom navigation, visible focus, reduced-motion support, and actionable error/empty states.

## Verification

- TypeScript check and Next.js production build.
- All 13 existing offline security/attribution tests.
- Guest UI smoke test in headless Chromium at 1440×900, 1024×768, 768×1024, 390×844 and 320×740. Checks navigation, editable agent form, empty history, wallet connection dialog, lack of horizontal overflow and page errors. External requests are blocked.
- UI screenshots reviewed locally. Run the smoke script with a running production build and Playwright installed: `BO_TEST_URL=http://localhost:3000 node tests/ui-smoke.cjs`. Optional `BO_CHROMIUM_EXECUTABLE` and `BO_SCREENSHOT_DIR` environment variables.

## Release gates

No actual wallet was connected, no live Base transaction was sent, and no USDC was spent during this offline UI test. Real Mini App host, connected-wallet, signed agent chat, and payment recovery flows still require staging verification. Phase 1's Redis/Groq configuration and remaining dependency advisories remain release gates. The build may report existing Viem/Ox dynamic-import and outdated Browserslist warnings.
