import { expect, type Page } from '@playwright/test';

/** Fixtures determinísticas — apenas dados fictícios do emulador. */
export const DEMO = {
	base: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
	adminEmail: 'admin@demo.local',
	adminPassword: 'demo-password-12345',
	guestToken: 'demo-token-alfa-0001',
	guestToken2: 'demo-token-bravo-0002',
};

export async function loginAdmin(page: Page) {
	await page.goto('/admin/login');
	await page.getByLabel(/email/i).fill(DEMO.adminEmail);
	await page.getByLabel(/senha/i).fill(DEMO.adminPassword);
	await page.getByRole('button', { name: /entrar/i }).click();
	// Espera o dashboard real (não a página de login, que também casa /admin/*)
	await expect(page.getByRole('heading', { name: /painel dos noivos/i })).toBeVisible({ timeout: 15_000 });
	await expect(page).not.toHaveURL(/\/admin\/login/);
}

export function uniqueSuffix(): string {
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
