// Guest UI smoke test. Requires Playwright and an already running production build.
// Run: BO_TEST_URL=http://localhost:3000 node tests/ui-smoke.cjs
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = new URL(process.env.BO_TEST_URL || "http://localhost:3000");
const launch = { headless: true };
if (process.env.BO_CHROMIUM_EXECUTABLE) {
  launch.executablePath = process.env.BO_CHROMIUM_EXECUTABLE;
  launch.args = ["--no-sandbox", "--disable-dev-shm-usage"];
}
(async () => {
  const browser = await chromium.launch(launch);
  try {
    for (const [width, height] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 740]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: "dark" });
      try {
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        // No external requests, real wallet connections, or transactions.
        await page.route("**/*", route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
        const url = new URL("/", base);
        if (width <= 900) url.searchParams.set("mini", "1");
        await page.goto(url.toString(), { waitUntil: "networkidle" });
        const heading = name => page.getByRole("heading", { name, exact: true }).waitFor();
        const noOverflow = async section => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, section + " at " + width);
        await heading("Oracle Chamber.");
        await heading("Daily GM");
        await heading("Premium Oracle");
        await noOverflow("Oracle");
        if (process.env.BO_SCREENSHOT_DIR) await page.screenshot({ path: process.env.BO_SCREENSHOT_DIR + "/bo-oracle-" + width + ".png", fullPage: true });
        const nav = page.getByRole("navigation", { name: width <= 900 ? "Mobile navigation" : "Main navigation" });
        await nav.getByRole("button", { name: width <= 900 ? "Agents" : "Agent Forge", exact: true }).click();
        await heading("Agent Forge.");
        await page.getByLabel("Agent name").fill("Test Oracle");
        assert.equal(await page.getByLabel("Agent name").inputValue(), "Test Oracle");
        await noOverflow("Agent");
        if (process.env.BO_SCREENSHOT_DIR) await page.screenshot({ path: process.env.BO_SCREENSHOT_DIR + "/bo-agent-" + width + ".png", fullPage: true });
        await nav.getByRole("button", { name: width <= 900 ? "History" : "Transmission History", exact: true }).click();
        await heading("Transmission History.");
        await page.getByText("Connect to see your history", { exact: true }).waitFor();
        await noOverflow("History");
        await nav.getByRole("button", { name: width <= 900 ? "Oracle" : "Oracle Chamber", exact: true }).click();
        await heading("Oracle Chamber.");
        await page.getByRole("button", { name: "Connect to consult", exact: true }).click();
        await page.getByRole("dialog").waitFor();
        assert.equal(await page.getByRole("dialog").count(), 1);
        await page.getByRole("dialog").getByRole("button", { name: /Base/i }).waitFor();
        await page.getByRole("dialog").getByRole("button", { name: /Browser Wallet/i }).waitFor();
        assert.deepEqual(errors, []);
        console.log(width + "x" + height + ": passed");
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
