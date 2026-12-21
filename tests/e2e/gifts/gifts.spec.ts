import { test, expect } from '@playwright/test';
import { DEMO, loginAdmin, uniqueSuffix } from '../fixtures/demo';

test.describe('Catálogo público (ETAPA 09.4)', () => {
	test('lista de presentes carrega sem erro', async ({ page }) => {
		await page.goto('/presentes');
		await expect(page.locator('main')).toBeVisible();
		await expect(page).not.toHaveURL(/\/admin/);
	});

	test('busca e filtros não quebram a página', async ({ page }) => {
		await page.goto('/presentes');
		const search = page.getByRole('searchbox', { name: /buscar/i });
		if (await search.count()) {
			await search.fill('panelas');
			await expect(page.locator('main')).toBeVisible();
		}
	});
});

test.describe('Admin — presentes (ETAPA 09.4)', () => {
	test('login admin e acesso ao painel de presentes', async ({ page }) => {
		await loginAdmin(page);
		await page.goto('/admin/presentes');
		await expect(page).toHaveURL(/\/admin\/presentes/);
		await expect(page.getByRole('heading', { name: /lista de presentes/i })).toBeVisible();
	});

	test('cria presente manual e aparece na lista', async ({ page }) => {
		await loginAdmin(page);
		await page.goto('/admin/presentes/novo');
		await page.getByRole('tab', { name: /manual/i }).click();
		const title = `Presente E2E ${uniqueSuffix()}`;
		await page.locator('#f-title').fill(title);
		await page.locator('#f-url').fill(`https://loja-e2e.example/produto-${uniqueSuffix()}`);
		await page.locator('#f-store').fill('Loja E2E');
		await page.locator('#f-qty').fill('1');
		// Categoria: primeira opção válida (não vazia)
		const category = page.locator('#f-category');
		await expect(category).toBeVisible();
		const options = await category.locator('option').evaluateAll((els) =>
			els.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
		);
		test.skip(options.length === 0, 'Nenhuma categoria ativa no seed — crie uma categoria antes.');
		await category.selectOption(options[0]!);
		await page.getByRole('button', { name: /publicar/i }).click();
		await expect(page).toHaveURL(/\/admin\/presentes/, { timeout: 15_000 });
		await expect(page.getByRole('link', { name: title }).first()).toBeVisible();
	});
});

test.describe('Convidado (ETAPA 09.4)', () => {
	test('convite válido abre a página pública', async ({ page }) => {
		await page.goto(`/convite/${DEMO.guestToken}`);
		await expect(page).toHaveURL(/\/convite\//);
		await expect(page.locator('body')).toBeVisible();
	});

	test('sem token, catálogo não exige login', async ({ page }) => {
		await page.goto('/presentes');
		await expect(page).not.toHaveURL(/\/convite\//);
		await expect(page.locator('main')).toBeVisible();
	});
});
