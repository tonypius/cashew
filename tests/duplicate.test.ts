import { describe, it, expect } from 'vitest';
import { computeHash } from '$lib/server/duplicate';

describe('computeHash', () => {
	it('produces consistent hash for same inputs', () => {
		const h1 = computeHash('2026-05-01', 45000, 'Swiggy', 'Assets:Bank:HDFC');
		const h2 = computeHash('2026-05-01', 45000, 'Swiggy', 'Assets:Bank:HDFC');
		expect(h1).toBe(h2);
	});

	it('produces different hash for different amounts', () => {
		const h1 = computeHash('2026-05-01', 45000, 'Swiggy', 'Assets:Bank:HDFC');
		const h2 = computeHash('2026-05-01', 50000, 'Swiggy', 'Assets:Bank:HDFC');
		expect(h1).not.toBe(h2);
	});

	it('normalizes payee to lowercase', () => {
		const h1 = computeHash('2026-05-01', 45000, 'Swiggy', 'Assets:Bank:HDFC');
		const h2 = computeHash('2026-05-01', 45000, 'SWIGGY', 'Assets:Bank:HDFC');
		expect(h1).toBe(h2);
	});
});
