// Read-only UI regression: never starts a session or submits a spot.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const engines = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.BROWSER_ENGINE || 'chromium';
const origin = process.env.PREVIEW_ORIGIN || 'http://127.0.0.1:3200';
const browser = await engines[engine].launch({ headless: true, ...(engine === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  for (const width of [320, 390, 430]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('cmaps_cookie_notice', '1');
      localStorage.setItem('cmaps_onboarding_v2', '1');
    });
    await page.goto(`${origin}/map`);
    const trigger = page.getByRole('button', { name: 'Aggiungi spot', exact: true });
    await trigger.tap();
    // One tap: no intermediate sheet and no sign-in. A guest lands on the form.
    await page.getByRole('dialog', { name: 'Aggiungi spot BMX', exact: true }).waitFor();
    assert.equal(await page.getByText('Vai in sessione').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Live', exact: true }).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${width}px: one tap opens the add spot form, no session entry, no overflow/errors`);
    await page.close();
  }
} finally {
  await browser.close();
}
