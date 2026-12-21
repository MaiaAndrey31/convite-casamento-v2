import { describe, expect, it } from 'vitest';
import { toPublicGiftDTO } from './public-dto';
import type { Gift } from './types';

function baseGift(over: Partial<Gift> = {}): Gift {
	return {
		id: 'g1',
		eventId: 'demo-evento-v2',
		title: 'Presente',
		productUrl: 'https://loja.com/p',
		storeName: 'Loja',
		storeDomain: 'loja.com',
		categoryId: 'c1',
		desiredQuantity: 1,
		publicationStatus: 'published',
		featured: false,
		sortOrder: 0,
		version: 0,
		createdAt: new Date(),
		updatedAt: new Date(),
		createdBy: 'admin',
		updatedBy: 'admin',
		additionalImages: [],
		...over,
	} as Gift;
}

describe('toPublicGiftDTO', () => {
	it('não expõe campos internos', () => {
		const dto = toPublicGiftDTO(baseGift(), { desired: 1, committed: 0, remaining: 1, derived: 'available' }, { showPrices: true });
		expect(dto).not.toHaveProperty('eventId');
		expect(dto).not.toHaveProperty('version');
		expect(dto).not.toHaveProperty('createdBy');
		expect(dto).not.toHaveProperty('updatedBy');
	});
	it('oculta preço quando showPrices=false', () => {
		const dto = toPublicGiftDTO(baseGift({ estimatedPriceInCents: 10000 }), { desired: 1, committed: 0, remaining: 1, derived: 'available' }, { showPrices: false });
		expect(dto.priceLabel).toBeNull();
		expect(dto.estimatedPriceInCents).toBeUndefined();
	});
	it('rejeita URL javascript:', () => {
		const dto = toPublicGiftDTO(baseGift({ productUrl: 'javascript:alert(1)' }), { desired: 1, committed: 0, remaining: 1, derived: 'available' }, { showPrices: true });
		expect(dto.productUrl).toBeUndefined();
	});
});
