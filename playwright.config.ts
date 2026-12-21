import { defineConfig, devices } from '@playwright/test';

/**
 * ETAPA 09 — Playwright (Chromium, desktop + mobile).
 * Pré-requisito: emulador rodando + seed (npm run emulator:seed && npm run gift:demo-seed)
 * e dev server em http://localhost:3000 (reuseExistingServer).
 */
export default defineConfig({
	testDir: './tests/e2e',
	timeout: 60_000,
	expect: { timeout: 10_000 },
	fullyParallel: false,
	retries: process.env.CI ? 1 : 0,
	reporter: [['html', { outputFolder: 'playwright-report' }], ['list']],
	use: {
		baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
		video: 'retain-on-failure',
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
		{ name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
	],
});
